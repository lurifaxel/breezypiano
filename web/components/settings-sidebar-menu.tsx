'use client';

import {
  Activity,
  Monitor,
  Keyboard,
  Music2,
  Sparkles,
  Settings,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useRef, type ReactNode } from 'react';

export type SettingsSection =
  | 'general'
  | 'appearance'
  | 'midi'
  | 'ai'
  | 'shortcuts'
  | 'diagnostics';

export function SettingsDialogFrame({
  open,
  section,
  onSelect,
  onClose,
  children,
}: {
  open: boolean;
  section: SettingsSection;
  onSelect: (section: SettingsSection) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const settingsHeadingRef = useRef<HTMLParagraphElement>(null);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent keepMounted initialFocus={settingsHeadingRef} className="flex h-[min(90dvh,900px)] w-[min(96vw,1680px)] max-w-none flex-col gap-0 overflow-hidden bg-background p-0 sm:w-[min(92vw,1680px)] sm:max-w-none sm:flex-row lg:w-[min(88vw,1680px)]">
        <DialogTitle className="sr-only">Settings</DialogTitle>
        <aside className="flex w-full shrink-0 flex-col overflow-hidden border-b border-border bg-muted/40 p-2 sm:w-48 sm:border-b-0 sm:border-r sm:p-3">
          <p ref={settingsHeadingRef} tabIndex={-1} data-testid="settings-modal-header" className="px-3 py-2 text-sm font-medium text-muted-foreground outline-none">Settings</p>
          <SettingsSidebarMenu
            section={section}
            collapsed={false}
            onSelect={onSelect}
            onClose={() => {}}
          />
        </aside>
        <div data-testid="settings-modal-content" className="min-w-0 flex-1 overflow-y-auto p-4 sm:px-8 sm:pt-4 sm:pb-8">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsSidebarButton({
  onClick,
  collapsed = false,
}: {
  onClick: () => void;
  collapsed?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={collapsed ? 'Settings' : undefined}
      title={collapsed ? 'Settings' : undefined}
      onClick={onClick}
      className={`flex h-10 w-full items-center rounded-lg px-3 text-sm ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'} text-muted-foreground hover:bg-white/5 hover:text-foreground`}
    >
      <Settings className="size-4 shrink-0" />
      <span data-sidebar-label className={collapsed ? 'lg:sr-only' : ''}>
        Settings
      </span>
    </button>
  );
}

const categories = [
  ['general', 'Account', Settings],
  ['appearance', 'Appearance', Monitor],
  ['midi', 'MIDI', Music2],
  ['ai', 'AI', Sparkles],
  ['shortcuts', 'Keyboard', Keyboard],
  ['diagnostics', 'Diagnostics', Activity],
] as const;

export function SettingsSidebarMenu({
  section,
  onSelect,
  onClose,
  collapsed = false,
}: {
  section: SettingsSection;
  onSelect: (section: SettingsSection) => void;
  onClose?: () => void;
  collapsed?: boolean;
}) {
  return (
    <>
      <nav
        aria-label="Settings categories"
        className="flex min-h-0 flex-1 gap-1 overflow-x-auto sm:flex-col sm:space-y-1 sm:overflow-x-hidden sm:overflow-y-auto"
      >
        {categories
          .filter(
            ([id]) =>
              id !== 'diagnostics' || process.env.NODE_ENV !== 'production',
          )
          .map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'page' : undefined}
              aria-label={collapsed ? label : undefined}
              title={collapsed ? label : undefined}
              onClick={() => {
                onSelect(id);
                onClose?.();
              }}
              className={`group flex w-auto shrink-0 items-center rounded-lg px-3 py-2.5 text-sm transition-colors sm:w-full ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'} ${section === id ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'}`}
            >
              <Icon className="size-4 shrink-0 text-inherit" />
              <span
                data-sidebar-label
                className={collapsed ? 'lg:sr-only' : ''}
              >
                {label}
              </span>
            </button>
          ))}
      </nav>
    </>
  );
}
