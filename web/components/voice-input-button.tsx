import { Mic, MicOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

type VoiceInputState = 'inactive' | 'listening' | 'speech-detected' | 'recording';

export function VoiceInputButton({ state, level, transcribing = false, onClick, disabled = false }: { state: VoiceInputState; level: number; transcribing?: boolean; onClick: () => void; disabled?: boolean }) {
  const active = state !== 'inactive';
  const fill = Math.round(Math.max(0, Math.min(1, level)) * 100);
  const label = state === 'inactive'
    ? 'Start transcription'
    : state === 'speech-detected'
      ? 'Stop transcription (speech detected)'
      : state === 'recording'
        ? 'Stop transcription (recording speech)'
        : 'Stop transcription (listening)';
  const accessibleLabel = transcribing ? `${label} (transcribing)` : label;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={accessibleLabel}
      aria-pressed={active}
      title={accessibleLabel}
      data-mic-state={state}
      disabled={disabled}
      className={`size-9 rounded-full border ${active ? 'border-amber-300/70 text-amber-300 hover:bg-transparent' : 'border-transparent text-muted-foreground'} ${state === 'speech-detected' ? 'animate-pulse ring-2 ring-amber-300/70' : state === 'recording' ? 'ring-2 ring-amber-300/70' : ''}`}
      style={active && fill > 0 ? { background: `linear-gradient(to top, rgba(250, 204, 21, 0.28) ${fill}%, transparent ${fill}%)` } : undefined}
    >
      <span className="relative grid place-items-center">
        {active ? <Mic data-testid="mic-active" /> : <MicOff data-testid="mic-inactive" />}
        {transcribing ? <span aria-hidden="true" data-testid="mic-transcribing" className="absolute -inset-1 animate-spin rounded-full border-2 border-amber-200/80 border-t-transparent" /> : null}
      </span>
    </Button>
  );
}
