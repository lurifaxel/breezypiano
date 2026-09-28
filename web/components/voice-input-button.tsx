import { Mic, MicOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function VoiceInputButton({ active, level, onClick, disabled = false }: { active: boolean; level: number; onClick: () => void; disabled?: boolean }) {
  const fill = Math.round(Math.max(0, Math.min(1, level)) * 100);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={active ? 'Stop transcription' : 'Start transcription'}
      aria-pressed={active}
      title={active ? 'Stop transcription' : 'Start transcription'}
      disabled={disabled}
      className={active ? 'size-9 rounded-full border border-amber-300/70 text-amber-300 hover:bg-transparent' : 'size-9 rounded-full border border-transparent text-muted-foreground'}
      style={active && fill > 0 ? { background: `linear-gradient(to top, rgba(250, 204, 21, 0.28) ${fill}%, transparent ${fill}%)` } : undefined}
    >
      {active ? <Mic data-testid="mic-active" /> : <MicOff data-testid="mic-inactive" />}
    </Button>
  );
}
