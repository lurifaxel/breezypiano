export const AUTO_SEND_SILENCE_MS = 1200;

export const canAutoSendDraft = (draft: string) => draft.trim().length >= 2;
