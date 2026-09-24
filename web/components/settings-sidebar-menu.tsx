'use client';

import {
  Activity,
  ArrowLeft,
  Keyboard,
  Music2,
  Sparkles,
  Settings,
} from 'lucide-react';

export type SettingsSection =
  | 'general'
  | 'midi'
  | 'ai'
  | 'shortcuts'
  | 'diagnostics';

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
  ['midi', 'MIDI', Music2],
  ['ai', 'AI', Sparkles],
  ['shortcuts', 'Keyboard', Keyboard],
  ['diagnostics', 'Diagnostics', Activity],
] as const;

export function SettingsSidebarMenu({
  section,
  onSelect,
  onBack,
  onClose,
  collapsed = false,
}: {
  section: SettingsSection;
  onSelect: (section: SettingsSection) => void;
  onBack: () => void;
  onClose?: () => void;
  collapsed?: boolean;
}) {
  return (
    <>
      <nav
        aria-label="Settings categories"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto"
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
              className={`flex w-full items-center px-3 py-2.5 text-sm ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'} ${section === id ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'}`}
            >
              <Icon className="size-4 shrink-0" />
              <span
                data-sidebar-label
                className={collapsed ? 'lg:sr-only' : ''}
              >
                {label}
              </span>
            </button>
          ))}
      </nav>
      <div className="-mb-8 mt-auto flex min-h-16 flex-col justify-center border-t border-white/8">
        <button
          type="button"
          aria-label={collapsed ? 'Back to app' : undefined}
          title={collapsed ? 'Back to app' : undefined}
          onClick={onBack}
          className={`flex w-full items-center px-3 py-1.5 text-sm ${collapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'} text-muted-foreground hover:bg-white/5 hover:text-foreground`}
        >
          <ArrowLeft className="size-4 shrink-0" />
          <span data-sidebar-label className={collapsed ? 'lg:sr-only' : ''}>
            Back to app
          </span>
        </button>
      </div>
    </>
  );
}
