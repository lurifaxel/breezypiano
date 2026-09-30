'use client';

import { useSyncExternalStore } from 'react';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { getVoiceTraceVisibility, setVoiceTraceVisibility, subscribeVoiceTraceVisibility } from '@/lib/voice-trace-visibility';
import { getVoiceClipCapture, setVoiceClipCapture, subscribeVoiceClipCapture } from '@/lib/voice-clip-capture-setting';

export function DiagnosticsSettingsPanel({
  title,
  verbose,
  onVerboseChange,
}: {
  title?: string;
  verbose: boolean;
  onVerboseChange: (enabled: boolean) => void;
}) {
  const voiceTraces = useSyncExternalStore(subscribeVoiceTraceVisibility, getVoiceTraceVisibility, () => false);
  const saveVoiceClips = useSyncExternalStore(subscribeVoiceClipCapture, getVoiceClipCapture, () => false);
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
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">Voice traces</p>
            <p className="text-sm text-muted-foreground">Show recognized voice messages in the chat while diagnosing dictation.</p>
          </div>
          <Switch aria-label="Voice traces" checked={voiceTraces} onCheckedChange={setVoiceTraceVisibility} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium">Save voice clips locally</p>
            <p className="text-sm text-muted-foreground">Save submitted audio clips and transcripts in web/artifacts/voice-clips. Local only; removed after 30 days or when the archive exceeds 100 MB.</p>
          </div>
          <Switch aria-label="Save voice clips locally" checked={saveVoiceClips} onCheckedChange={setVoiceClipCapture} />
        </div>
        <p className="text-sm text-muted-foreground">
          Logs appear in the dev console and are saved to web/artifacts/guide-logs for 30 days, up to 50 MB.
        </p>
        <p className="text-sm text-muted-foreground">
          Local traces include AI prompts, responses, and saved memories. Known credential fields and common token formats are redacted.
        </p>
        </CardContent>
      </Card>
    </div>
  );
}
