export const AUTO_SEND_SILENCE_MS = 1200;

export const canAutoSendDraft = (draft: string) => draft.trim().length >= 2;

export const appendVoiceDraftText = (draft: string, text: string) =>
  `${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}${text.trim()}`;

export const waitForRequestIdle = async (isBusy: () => boolean, subscribe: (resume: () => void) => void) => {
  while (isBusy()) await new Promise<void>((resolve) => subscribe(resolve));
};

export const preservedDictationFromCalls = (calls: Array<{ name: string; arguments: string }>) => {
  let text = '';
  for (const call of calls) {
    if (call.name !== 'preserve_dictation') continue;
    try {
      const parsed = JSON.parse(call.arguments) as { text?: unknown };
      if (typeof parsed.text === 'string') text = parsed.text;
    } catch { /* Incomplete tool arguments are not user text. */ }
  }
  return text;
};

export const hasVoiceReplyOutput = (text: string, visualCount: number, hasParts: boolean) =>
  Boolean(text || visualCount || hasParts);

export const actionFailureMessage = (result: unknown, fallback: string) =>
  result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
    ? result.error
    : fallback;
