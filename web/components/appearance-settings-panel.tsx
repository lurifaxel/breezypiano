'use client';

import { Switch } from './ui/switch';

export function AppearanceSettingsPanel({
  darkMode,
  onDarkModeChange,
}: {
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-border py-4">
        <div>
          <p className="font-medium">Dark mode</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Use a darker color scheme on this device.
          </p>
        </div>
        <Switch
          aria-label="Dark mode"
          checked={darkMode}
          onCheckedChange={onDarkModeChange}
        />
    </div>
  );
}
