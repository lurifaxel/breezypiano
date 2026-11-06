'use client';

import type { TranscriptionProvider } from '@/lib/ai-transcription-provider';

type Props = {
  provider: TranscriptionProvider;
  mistralApiKey: string;
  onProviderChange: (provider: TranscriptionProvider) => void;
  onMistralApiKeyChange: (key: string) => void;
};

export function TranscriptionProviderSetting({ provider, mistralApiKey, onProviderChange, onMistralApiKeyChange }: Props) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2">
        <label htmlFor="ai-transcription-provider" className="font-medium">Chat transcription provider</label>
        <select
          id="ai-transcription-provider"
          aria-label="Chat transcription provider"
          value={provider}
          onChange={(event) => onProviderChange(event.target.value as TranscriptionProvider)}
          className="h-10 rounded-lg border border-input bg-transparent px-3 py-1 text-sm text-foreground"
        >
          <option value="openai">OpenAI</option>
          <option value="voxtral">Voxtral Mini Transcribe 3</option>
          <option value="browser">Browser speech recognition</option>
        </select>
      </div>
      {provider === 'voxtral' ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="mistral-api-key" className="text-xs font-medium uppercase tracking-[0.14em] text-amber-200/80">Mistral API key</label>
          <input
            id="mistral-api-key"
            aria-label="Mistral API key"
            type="password"
            autoComplete="off"
            value={mistralApiKey}
            onChange={(event) => onMistralApiKeyChange(event.target.value)}
            placeholder="Enter Mistral API key"
            className="h-10 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <p className="text-xs text-muted-foreground">Stored in this browser and sent only with Voxtral transcription requests.</p>
        </div>
      ) : null}
    </div>
  );
}
