'use client';

import { useState } from 'react';
import { ChevronDown, LogIn, LogOut, Settings, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { browserBackupWarning } from '@/lib/account-auth-copy';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const accountMenuItemClass = 'text-muted-foreground hover:bg-white/5 hover:text-foreground focus:bg-white/5 focus:text-foreground focus:**:!text-foreground data-highlighted:bg-white/5 data-highlighted:text-foreground data-highlighted:**:!text-foreground';

export function SidebarAccountMenu({
  signedIn,
  email,
  name,
  plan,
  collapsed,
  defaultOpen = false,
  onAccountClick,
  onLogin,
  onLogout,
}: {
  signedIn: boolean;
  email: string;
  name?: string;
  plan: string;
  collapsed: boolean;
  defaultOpen?: boolean;
  onAccountClick: () => void;
  onLogin: () => void;
  onLogout: () => void | Promise<void>;
}) {
  const nameCandidate = name?.trim().split(/\s+/)[0] || email.split('@')[0]?.split(/[._+-]/)[0] || 'Account';
  const firstName = nameCandidate[0]?.toLocaleUpperCase() + nameCandidate.slice(1);
  const label = signedIn ? firstName : 'Anonymous';
  const [actionStatus, setActionStatus] = useState('');
  const handleLogout = async () => {
    setActionStatus('');
    try {
      await onLogout();
    } catch {
      setActionStatus('Could not log out. Please try again.');
    }
  };

  return (
    <div data-testid="sidebar-account-menu" className="mt-auto border-t border-white/8 pt-1 pb-1">
      <DropdownMenu defaultOpen={defaultOpen}>
        {signedIn ? (
          <DropdownMenuTrigger render={<Button type="button" variant="ghost" aria-label={`Account: ${label}, ${plan}`} title={`${label} · ${plan}`} className={`relative top-3 h-11 w-full justify-start gap-2 rounded-xl px-2 text-left hover:bg-white/[0.06] aria-expanded:bg-white/10 aria-expanded:text-foreground ${collapsed ? 'lg:justify-center' : ''}`} data-testid="sidebar-account-trigger" />}>
            <AccountTriggerContents collapsed={collapsed} label={label} plan={plan} firstName={firstName} signedIn />
          </DropdownMenuTrigger>
        ) : (
          <Tooltip>
          <TooltipTrigger render={<DropdownMenuTrigger render={<Button type="button" variant="ghost" aria-label={`Account: ${label}, ${plan}`} aria-describedby="account-backup-warning-tooltip" className={`relative top-3 h-11 w-full justify-start gap-2 rounded-xl px-2 text-left hover:bg-white/[0.06] aria-expanded:bg-white/10 aria-expanded:text-foreground ${collapsed ? 'lg:justify-center' : ''}`} data-testid="sidebar-account-trigger" />} />}>
              <AccountTriggerContents collapsed={collapsed} label={label} plan={plan} firstName={firstName} signedIn={false} />
            </TooltipTrigger>
            <TooltipContent id="account-backup-warning-tooltip" role="tooltip" side="top" className="max-w-64 whitespace-normal text-left">{browserBackupWarning}</TooltipContent>
          </Tooltip>
        )}
        <DropdownMenuContent align="start" side="top" sideOffset={8} className="rounded-xl border border-white/10 bg-zinc-900 p-2 shadow-xl">
          {signedIn ? <div className="px-2 py-2 text-sm text-muted-foreground">{email}</div> : null}
          <DropdownMenuItem className={accountMenuItemClass} onClick={onAccountClick}>
            <Settings className="text-inherit" /> Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator className="my-2" />
          {signedIn ? (
            <DropdownMenuItem className={accountMenuItemClass} onClick={() => { void handleLogout(); }}>
              <LogOut className="text-inherit" /> Log out
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className={accountMenuItemClass} onClick={onLogin}>
              <LogIn className="text-inherit" /> Log in
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {actionStatus ? <output className="block px-2 pt-2 text-xs text-red-300">{actionStatus}</output> : null}
    </div>
  );
}

function AccountTriggerContents({ collapsed, label, plan, firstName, signedIn }: { collapsed: boolean; label: string; plan: string; firstName: string; signedIn: boolean }) {
  return <>
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-medium text-foreground">
      {signedIn ? firstName[0]?.toLocaleUpperCase() : <TriangleAlert data-testid="account-backup-warning-icon" aria-hidden="true" className="size-4 text-red-400" />}
    </span>
    <span data-sidebar-label className={`min-w-0 flex-1 truncate text-sm ${collapsed ? 'lg:sr-only' : ''}`}>
      {label} <span className="text-muted-foreground">· {plan}</span>
    </span>
    <ChevronDown className={`size-4 shrink-0 text-muted-foreground ${collapsed ? 'lg:hidden' : ''}`} />
  </>;
}
