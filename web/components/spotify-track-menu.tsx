'use client';

import { ExternalLink } from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

type Props = {
  title: string;
  hasTrack: boolean;
  onOpenApp: () => void;
  onOpenWeb: () => void;
  onAddTrack: () => void;
};

const SpotifyIcon = ({ className }: { className?: string }) => <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M7 9.5c3.2-1 7.2-.7 10.2.7M7.7 12.4c2.6-.7 5.8-.5 8.2.6M8.5 15.2c1.8-.4 4-.2 5.7.5" stroke="rgb(24 24 27)" strokeWidth="1.5" strokeLinecap="round" /></svg>;

export function SpotifyTrackMenu({ title, hasTrack, onOpenApp, onOpenWeb, onAddTrack }: Props) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={hasTrack ? `Spotify options for ${title}` : `Add Spotify link for ${title}`} title={hasTrack ? 'Spotify options' : 'Add Spotify link'} className={hasTrack ? 'text-[#1ed760] hover:text-[#1ed760]' : 'text-muted-foreground/60'} data-testid={`spotify-track-menu-${title}`} />}>
      <SpotifyIcon className="size-4" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-48">
      {hasTrack ? <>
        <DropdownMenuItem onClick={onOpenApp}><SpotifyIcon className="size-4 text-[#1ed760]" /> Open in Spotify app</DropdownMenuItem>
        <DropdownMenuItem onClick={onOpenWeb}><ExternalLink /> Open in Spotify web player</DropdownMenuItem>
      </> : <DropdownMenuItem onClick={onAddTrack}>Add Spotify link</DropdownMenuItem>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
