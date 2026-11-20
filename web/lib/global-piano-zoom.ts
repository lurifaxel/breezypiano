export const pianoFitZoom = (viewportWidth: number, whiteKeyWidth: number) => Math.min(2, viewportWidth / (52 * whiteKeyWidth));
export const clampPianoZoom = (zoom: number, viewportWidth: number, whiteKeyWidth: number) => Math.max(pianoFitZoom(viewportWidth, whiteKeyWidth), Math.min(2, zoom));
export const pianoZoomScrollLeft = (scrollLeft: number, anchor: number, previousZoom: number, nextZoom: number) => Math.max(0, (scrollLeft + anchor) * nextZoom / previousZoom - anchor);
export const pianoZoomAfterResize = (zoom: number, previousFit: number, nextFit: number) => Math.abs(zoom - previousFit) < 0.001 ? nextFit : Math.max(zoom, nextFit);
