'use client';

import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import type { SpotifyPlaybackAccess } from './spotify-track-controls';

type Props = {
  title: string;
  hasTrack: boolean;
  onOpenApp: () => void;
  onOpenWeb: () => void;
  onAddTrack: () => void;
  onConnect?: () => void;
  access?: SpotifyPlaybackAccess;
};

const SpotifyIcon = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" fill="currentColor" />
    <path
      d="M7 9.5c3.2-1 7.2-.7 10.2.7M7.7 12.4c2.6-.7 5.8-.5 8.2.6M8.5 15.2c1.8-.4 4-.2 5.7.5"
      stroke="rgb(24 24 27)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export function SpotifyTrackMenu({
  title,
  hasTrack,
  onOpenApp,
  onOpenWeb,
  onAddTrack,
  onConnect,
  access,
}: Props) {
  const [planHintOpen, setPlanHintOpen] = useState(false);
  if (hasTrack && access === 'disconnected') {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Connect Spotify"
        title="Connect Spotify"
        className="text-muted-foreground/50"
        onClick={onConnect}
      >
        <SpotifyIcon className="size-4" />
      </Button>
    );
  }
  if (hasTrack && (access === 'breezy-plan-restricted' || access === 'spotify-premium-required')) {
    const message = access === 'spotify-premium-required'
      ? 'Spotify playback requires Spotify Premium'
      : 'Spotify playback requires a paid Breezy Piano plan';
    return (
      <span className="relative inline-flex" onFocus={() => setPlanHintOpen(true)} onBlur={() => setPlanHintOpen(false)}>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={message}
          aria-disabled="true"
          title={message}
          className="text-muted-foreground/50"
          onClick={() => setPlanHintOpen((open) => !open)}
        >
          <SpotifyIcon className="size-4" />
        </Button>
        {planHintOpen ? (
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
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={
              hasTrack
                ? `Spotify options for ${title}`
                : `Add Spotify link for ${title}`
            }
            title={hasTrack ? 'Spotify options' : 'Add Spotify link'}
            className={
              hasTrack
                ? 'text-[#1ed760] hover:text-[#1ed760]'
                : 'text-muted-foreground/60'
            }
            data-testid={`spotify-track-menu-${title}`}
          />
        }
      >
        <SpotifyIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        {hasTrack ? (
          <>
            <DropdownMenuItem onClick={onOpenApp}>
              <SpotifyIcon className="size-4 text-[#1ed760]" /> Open in Spotify
              app
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenWeb}>
              <ExternalLink /> Open in Spotify web player
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onClick={onAddTrack}>
            Add Spotify link
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
