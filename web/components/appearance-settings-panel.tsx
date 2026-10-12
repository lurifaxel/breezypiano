'use client';

import { Card, CardContent } from './ui/card';
import { Switch } from './ui/switch';

export function AppearanceSettingsPanel({
  darkMode,
  onDarkModeChange,
}: {
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
}) {
  return (
    <Card className="border-border bg-card/80 shadow-xl backdrop-blur">
      <CardContent className="flex items-center justify-between gap-4 p-6">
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
      </CardContent>
    </Card>
  );
}
