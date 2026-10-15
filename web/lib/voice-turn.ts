export const AUTO_SEND_SILENCE_MS = 1200;

export const canAutoSendDraft = (draft: string) => draft.trim().length >= 2;
export const shouldAutoSendPreservedDictation = (enabled: boolean, text: string) => enabled && canAutoSendDraft(text);
const normalizedVoiceText = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const shouldQueuePreservedDictation = (hasReply: boolean, original: string, preserved: string) =>
  !hasReply && Boolean(normalizedVoiceText(preserved)) && normalizedVoiceText(original) !== normalizedVoiceText(preserved);
export const completeVoiceDictation = <T extends { id: string; transcript: string; status?: 'dictating' }>(turns: T[], id: string, transcript: string) => turns.map((turn) =>
  turn.id === id ? { ...turn, transcript, status: undefined } : turn,
);
export const isVoiceTurnReady = (status?: 'dictating') => status !== 'dictating';
export const queuedTurnTarget = <T extends { id: string }>(turns: T[], selector: 'latest' | 'next', currentId?: string) =>
  selector === 'latest' ? [...turns].reverse().find((turn) => turn.id !== currentId) : turns.find((turn) => turn.id !== currentId);

export const appendVoiceDraftText = (draft: string, text: string) =>
  `${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}${text.trim()}`;

export const isSupportedTranscriptionLanguage = (language: string) => {
  const code = language.split('-')[0]?.toLowerCase();
  return code && /^[a-z]{2}$/.test(code) ? code : undefined;
};

export const isActionableTranscriptionFailure = (status: number | undefined, message: string | undefined, errorName?: string) => {
  if ((status === 401 || status === 403 || status === 429) && message) return message;
  if (errorName === 'NotAllowedError' || errorName === 'SecurityError') return 'Allow microphone access in your browser settings, then try again.';
  if (errorName === 'NotFoundError') return 'No microphone was found. Connect a microphone, then try again.';
  if (errorName === 'NotReadableError') return 'The microphone is unavailable. Close other apps using it, then try again.';
  return undefined;
};

export const resolveQueuedVoiceCommand = (transcript: string): 'latest' | 'next' | null => {
  const words = transcript.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ');
  if (/^(cancel|delete|remove) (?:(?:the|my) )?(?:latest|last|most recent) queued (?:voice )?(message|turn)$/.test(words)) return 'latest';
  if (/^(cancel|delete|remove) (?:(?:the|my) )?(?:next|first) queued (?:voice )?(message|turn)$/.test(words)) return 'next';
  if (/^(cancel|delete|remove) (?:(?:the|my) )?queued (?:voice )?(message|turn)$/.test(words)) return 'latest';
  if (/^(ta bort|avbryt|radera) (?:det )?(?:senaste|sista) (?:köade|väntande) (?:röst )?(meddelande|meddelandet|tur|turen)$/.test(words)) return 'latest';
  if (/^(ta bort|avbryt|radera) (?:det )?(?:nästa|första) (?:köade|väntande) (?:röst )?(meddelande|meddelandet|tur|turen)$/.test(words)) return 'next';
  return null;
};

export const resolveComposerVoiceCommand = (transcript: string): 'stop' | 'send' | null => {
  const words = transcript.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ');
  if (['stop ai', 'stop the ai', 'stop response', 'cancel ai request'].includes(words)) return 'stop';
  if (['send message', 'send the message', 'send draft', 'submit message'].includes(words)) return 'send';
  return null;
};

export const isVoiceTurnBlocked = (busy: boolean, pendingAction: boolean, dictating = false) => busy || pendingAction || dictating;

const normalizeConfirmationTranscript = (transcript: string) => transcript.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim().replace(/\s+/g, ' ');

export const voiceConfirmationIntent = (transcript: string): 'confirm' | 'cancel' | null => {
  const words = normalizeConfirmationTranscript(transcript);
  if (['yes', 'yes please', 'confirm', 'confirm it', 'do it', 'go ahead', 'proceed', 'delete song', 'delete section'].includes(words)) return 'confirm';
  if (['no', 'no thanks', 'cancel', 'cancel it', 'keep it', 'do not delete'].includes(words)) return 'cancel';
  return null;
};
export const handleSongDeletionVoiceConfirmation = (actionType: string | undefined, transcript: string, confirm: () => void, cancel: () => void) => {
  if (actionType !== 'delete_song' && actionType !== 'delete_section') return false;
  const words = normalizeConfirmationTranscript(transcript);
  if ((words === 'delete song' && actionType !== 'delete_song') || (words === 'delete section' && actionType !== 'delete_section')) return true;
  const intent = voiceConfirmationIntent(transcript);
  if (!intent) return true;
  (intent === 'confirm' ? confirm : cancel)();
  return true;
};
export const resumeIdleWaiters = (busy: boolean, pendingAction: boolean, waiters: Array<() => void>) => {
  if (!isVoiceTurnBlocked(busy, pendingAction)) waiters.splice(0).forEach((resume) => resume());
};
export const isVoiceTurnCurrent = (queuedGeneration: number, currentGeneration: number) => queuedGeneration === currentGeneration;
export const shouldRestartVoiceRecognition = (shouldKeepListening: boolean, isCurrentRecognition: boolean) => shouldKeepListening && isCurrentRecognition;
export const isVoiceConfirmationCurrent = (capturedAction: unknown, currentAction: unknown, capturedExternalToken: unknown, currentExternalToken: unknown) => capturedAction === currentAction && capturedExternalToken === currentExternalToken;
export const voiceTranscriptForGeneration = (capturedGeneration: number, currentGeneration: number, transcript: string) =>
  capturedGeneration === currentGeneration ? transcript : null;
export const editTargetForSubmission = (editingMessageId: string | null, voiceRouting: boolean) => voiceRouting ? null : editingMessageId;
export const draftAfterMessageEdit = (composerDraft: string, voiceReceivedDuringEdit: string) => appendVoiceDraftText(composerDraft, voiceReceivedDuringEdit);

export const createOrderedVoiceResults = <T,>() => {
  let nextIndex = 0;
  const results = new Map<number, T>();
  return {
    complete(index: number, result: T) {
      results.set(index, result);
      const ready: T[] = [];
      while (results.has(nextIndex)) {
        ready.push(results.get(nextIndex)!);
        results.delete(nextIndex++);
      }
      return ready;
    },
  };
};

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
