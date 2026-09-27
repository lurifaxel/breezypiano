export const AUTO_SEND_SILENCE_MS = 1200;

export const canAutoSendDraft = (draft: string) => draft.trim().length >= 2;

export const appendVoiceDraftText = (draft: string, text: string) =>
  `${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}${text.trim()}`;
