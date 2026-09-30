const storageKey = 'breezypiano-save-voice-clips';
const changeEvent = 'breezypiano-save-voice-clips-change';
let fallback = false;

export const subscribeVoiceClipCapture = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener(changeEvent, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(changeEvent, callback);
  };
};

export const getVoiceClipCapture = () => {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(storageKey) === 'true'; } catch { return fallback; }
};

export const setVoiceClipCapture = (enabled: boolean) => {
  fallback = enabled;
  try { window.localStorage.setItem(storageKey, String(enabled)); } catch { /* Local clip capture is optional. */ }
  window.dispatchEvent(new Event(changeEvent));
};
