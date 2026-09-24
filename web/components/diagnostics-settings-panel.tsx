'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';

const exportDiagnosticsTitle =
  'Downloads recent troubleshooting events. API keys and chat text are excluded.';

export function DiagnosticsSettingsPanel({
  verbose,
  onVerboseChange,
  onExport,
}: {
  verbose: boolean;
  onVerboseChange: (enabled: boolean) => void;
  onExport: () => void;
}) {
  return (
    <Card data-testid="diagnostics-settings-card" className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
      <CardHeader>
        <CardTitle>Diagnostics</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">Verbose guide logs</p>
            <p className="text-sm text-muted-foreground">
              Include raw clicks, keyboard presses, and MIDI events.
            </p>
          </div>
          <Switch
            aria-label="Verbose guide logs"
            checked={verbose}
            onCheckedChange={onVerboseChange}
          />
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            title={exportDiagnosticsTitle}
            onClick={onExport}
          >
            Export diagnostics
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
