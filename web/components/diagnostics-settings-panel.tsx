'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';

const exportDiagnosticsTitle =
  'Downloads recent troubleshooting events. API keys and chat text are excluded.';

export function DiagnosticsSettingsPanel({
  title,
  verbose,
  onVerboseChange,
  onExport,
}: {
  title?: string;
  verbose: boolean;
  onVerboseChange: (enabled: boolean) => void;
  onExport: () => void;
}) {
  return (
    <div>
      {title ? <h1 className="mb-4 text-xl font-medium">{title}</h1> : null}
      <Card data-testid="diagnostics-settings-card" className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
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
    </div>
  );
}
