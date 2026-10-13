'use client';

import { Switch } from '@/components/ui/switch';

export function PracticeActivitySetting({ enabled, onEnabledChange }: { enabled: boolean; onEnabledChange: (enabled: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4 rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 dark:border-blue-300/30 dark:bg-blue-300/10">
    <div>
      <p className="font-medium">Include activity summary in AI context</p>
      <p className="text-sm text-muted-foreground">Local development setting for testing hidden practice context.</p>
    </div>
    <Switch aria-label="Include activity summary in AI context" checked={enabled} onCheckedChange={onEnabledChange} />
  </div>;
}
