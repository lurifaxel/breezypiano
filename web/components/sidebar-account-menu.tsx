'use client';

import { AlertTriangle, LogIn, LogOut, UserRound } from 'lucide-react';

export function SidebarAccountMenu({
  signedIn,
  email,
  plan,
  collapsed,
  mode = 'both',
  onAccountClick,
  onLogin,
  onLogout,
}: {
  signedIn: boolean;
  email: string;
  plan: string;
  collapsed: boolean;
  mode?: 'summary' | 'action' | 'both';
  onAccountClick: () => void;
  onLogin: () => void;
  onLogout: () => void;
}) {
  return (
    <>
      {mode !== 'action' ? <button
        type="button"
        aria-label={signedIn ? `${email}, ${plan} plan` : 'Not signed in'}
        title={signedIn ? `${email} · ${plan}` : 'Not signed in'}
        onClick={onAccountClick}
        className={`mb-3 flex w-full items-center rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2 text-left hover:bg-white/[0.06] ${collapsed ? 'gap-3 lg:justify-center lg:gap-0 lg:px-2' : 'gap-3'}`}
      >
        <UserRound className="size-4 shrink-0 text-muted-foreground" />
        <span data-sidebar-label className={`min-w-0 ${collapsed ? 'lg:sr-only' : ''}`}>
          <span className="block truncate text-sm">{signedIn ? email : 'Not signed in'}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{plan}</span>
        </span>
      </button> : null}
      {mode !== 'action' && !signedIn ? (
        <div
          role="note"
          aria-label="Your data stays in this browser and is not backed up"
          title="Your songs and chats stay in this browser and are not backed up."
          className={`mb-2 flex items-center rounded-md px-3 py-1.5 text-xs text-amber-100/80 ${collapsed ? 'gap-3 lg:justify-center lg:gap-0 lg:px-2' : 'gap-2'}`}
        >
          <AlertTriangle className="size-3.5 shrink-0" />
          <span data-sidebar-label className={collapsed ? 'lg:sr-only' : ''}>Browser data is not backed up</span>
        </div>
      ) : null}
      {mode !== 'summary' ? <div className="mt-2 border-t border-white/8 pt-2">
        {signedIn ? (
          <button type="button" aria-label="Log out" title="Log out" onClick={onLogout} className={`flex h-10 w-full items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'}`}>
            <LogOut className="size-4 shrink-0" />
            <span data-sidebar-label className={collapsed ? 'lg:sr-only' : ''}>Log out</span>
          </button>
        ) : (
          <button type="button" aria-label="Log in" title="Log in" onClick={onLogin} className={`flex h-10 w-full items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'}`}>
            <LogIn className="size-4 shrink-0" />
            <span data-sidebar-label className={collapsed ? 'lg:sr-only' : ''}>Log in</span>
          </button>
        )}
      </div> : null}
    </>
  );
}
