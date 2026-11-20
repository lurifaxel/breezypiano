const storageKey = 'breezypiano-chord-overview-zoom';
const eventName = 'breezypiano-chord-overview-zoom';
export const defaultChordOverviewZoom = 0.75;

export function readChordOverviewZoom(fallback = defaultChordOverviewZoom) {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const zoom = stored === null ? fallback : Number(stored);
    return Number.isFinite(zoom) && zoom > 0 && zoom <= 2 ? zoom : fallback;
  } catch { return fallback; }
}

export function setChordOverviewZoom(zoom: number, minimum = 0.5) {
  const next = Math.max(minimum, Math.min(2, zoom));
  try { window.localStorage.setItem(storageKey, String(next)); } catch { /* Storage is optional. */ }
  window.dispatchEvent(new CustomEvent(eventName, { detail: next }));
}

export { eventName as chordOverviewZoomEvent };
