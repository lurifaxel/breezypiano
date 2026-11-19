const storageKey = 'breezypiano-chord-overview-zoom';
const eventName = 'breezypiano-chord-overview-zoom';
export const defaultChordOverviewZoom = 0.75;

export function readChordOverviewZoom() {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const zoom = stored === null ? defaultChordOverviewZoom : Number(stored);
    return Number.isFinite(zoom) && zoom >= 0.5 && zoom <= 2 ? zoom : defaultChordOverviewZoom;
  } catch { return defaultChordOverviewZoom; }
}

export function setChordOverviewZoom(zoom: number) {
  const next = Math.max(0.5, Math.min(2, zoom));
  try { window.localStorage.setItem(storageKey, String(next)); } catch { /* Storage is optional. */ }
  window.dispatchEvent(new CustomEvent(eventName, { detail: next }));
}

export { eventName as chordOverviewZoomEvent };
