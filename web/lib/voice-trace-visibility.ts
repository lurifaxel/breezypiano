const storageKey = 'breezypiano-show-voice-transcripts';
const changeEvent = 'breezypiano-voice-transcript-visibility-change';
let fallback = true;

export const subscribeVoiceTraceVisibility = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener(changeEvent, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(changeEvent, callback);
  };
};

export const getVoiceTraceVisibility = () => {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(storageKey) !== 'false'; } catch { return fallback; }
};

export const setVoiceTraceVisibility = (enabled: boolean) => {
  fallback = enabled;
  try { window.localStorage.setItem(storageKey, String(enabled)); } catch { /* Local trace visibility is optional. */ }
  window.dispatchEvent(new Event(changeEvent));
};
